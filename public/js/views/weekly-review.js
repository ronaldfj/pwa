/* Revisión semanal: el único lugar donde se nombra el estado de la semana
   (regla 8). Balance de las 6 áreas, avance por meta, usos de Sustituir,
   gratitud, una reflexión rotativa y tres preguntas. */

import { append, div, esc, progressBar, backButton, plural } from '../ui/dom.js';
import { go } from '../ui/router.js';
import { state } from '../store.js';
import { goalById } from '../goals.js';
import { AREAS, AREA_KEYS, WEEK_STATES, WEEKLY_REFLECTIONS } from '../content.js';
import { todayKey, addDays } from '../dates.js';
import { diagnose, weekProgress, areaBalance, neglectedArea, neglectText, isActive } from '../engine.js';

const lastSevenDays = today => Array.from({ length: 7 }, (_, i) => addDays(today, -i));
const percent = p => p.total ? Math.round(p.done / p.total * 100) : 0;

export function renderWeeklyReview(){
  const today = todayKey();
  backButton(() => go('hoy'));
  renderState(today);
  renderAreaBalance(today);
  renderSubstituteUse(today);
  renderGoalProgress(today);
  renderGratitude(today);
  const reflection = WEEKLY_REFLECTIONS[weekOfYear() % WEEKLY_REFLECTIONS.length];
  append('<div class="card"><div class="secthead">Reflexión de la semana · ' + reflection.t + '</div>' +
    '<div class="sub" style="margin:0;">' + reflection.p + '</div></div>');
  append('<div class="card"><div class="secthead">Tres preguntas (piénsalas)</div>' +
    '<div class="sub" style="margin:0;">1. ¿Qué hizo que la semana funcionara?<br>2. ¿Qué te drenó?<br>3. ¿Estas acciones siguen siendo las correctas?</div></div>');
}

function weekOfYear(){
  const now = new Date(), firstOfJanuary = new Date(now.getFullYear(), 0, 1);
  return Math.floor((now - firstOfJanuary) / (7 * 86400000));
}

function renderState(today){
  const diag = diagnose(state.logs, today), s = WEEK_STATES[diag.state], week = diag.week;
  append('<div class="card"><div class="q">Revisión semanal</div>' +
    '<div style="display:flex; align-items:center; gap:10px; margin-top:12px;">' +
    '<span class="chip" style="background:' + s.bg + '; color:' + s.color + ';">' + s.nom + '</span>' +
    (week.n ? '<span class="sub" style="margin:0;">' + (week.cump !== null ? 'cumplim. ' + week.cump + '% · ' : '') + 'paz ' + week.paz + ' · energía ' + week.ener + '</span>' : '') +
    '</div><div class="msgbox">' + esc(s.msg) + '</div></div>');
}

// Siempre las 6 áreas: un área sin acción también es un dato (espejo, no juez).
function renderAreaBalance(today){
  const neglected = neglectedArea(areaBalance(state.logs, state.actions, today));
  const list = append('<div class="card"><div class="secthead">Balance por área · 7 días</div>' +
    (neglected ? '<div class="sub" style="margin:0 0 4px; font-size:12px;"><b style="color:' + AREAS[neglected.key].color + ';">' + AREAS[neglected.key].nom + '</b>: ' + neglectText(neglected) + '.</div>' : '') +
    '<div id="bl"></div></div>').querySelector('#bl');
  AREA_KEYS.forEach(k => {
    const area = AREAS[k], areaActions = state.actions.filter(a => a.area === k && isActive(a));
    const progress = weekProgress(state.logs, state.actions, today, a => a.area === k);
    const value = !areaActions.length ? 'sin acción' : (progress.total ? percent(progress) + '%' : '—');
    list.appendChild(div('<div style="margin-top:9px;"><div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;">' +
      '<span style="color:' + (areaActions.length ? area.color : 'var(--muted)') + '; font-weight:600;">' + area.nom + '</span><span style="color:var(--muted);">' + value + '</span></div>' +
      progressBar(percent(progress), area.color) + '</div>'));
  });
}

function renderSubstituteUse(today){
  const uses = lastSevenDays(today).reduce((n, d) => n + (state.subs[d] || 0), 0);
  if(!uses) return;
  append('<div class="card" style="font-size:13px; color:var(--muted);">Usaste <b style="color:var(--text);">Sustituir</b> ' + uses + ' ' + plural(uses, 'vez', 'veces') + ' esta semana. Cada una fue un pensamiento que elegiste tú. Si el número crece mucho, tu paz mental te está hablando.</div>');
}

function renderGoalProgress(today){
  const withGoal = state.actions.filter(a => a.goalId && isActive(a));
  if(!withGoal.length) return;
  const goalIds = [...new Set(withGoal.map(a => a.goalId))];
  const list = append('<div class="card"><div class="secthead">Avance hacia tus metas · 7 días</div><div id="av"></div></div>').querySelector('#av');
  goalIds.forEach(id => {
    const goal = goalById(id);
    if(!goal) return;
    const progress = weekProgress(state.logs, state.actions, today, a => a.goalId === id);
    list.appendChild(div('<div style="margin-top:9px;"><div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px; gap:8px;">' +
      '<span style="line-height:1.4;">' + (goal.principal ? '⭐ ' : '') + esc(goal.name) + '</span>' +
      '<span style="color:var(--muted); flex-shrink:0;">' + progress.done + ' de ' + progress.total + '</span></div>' +
      progressBar(percent(progress)) + '</div>'));
  });
  const habits = state.actions.filter(a => !a.goalId).length;
  if(habits) list.appendChild(div('<div class="sub" style="margin-top:10px; font-size:11.5px;">Además sostienes ' + habits + ' ' + plural(habits, 'hábito', 'hábitos') + ' de vida — esos no avanzan hacia nada: son la vida misma.</div>'));
}

function renderGratitude(today){
  const nights = lastSevenDays(today).map(day => ({ day, log: state.logs[day] }))
    .filter(({ log }) => log && log.pm && log.pm.grat && log.pm.grat.length);
  if(!nights.length) return;
  const list = append('<div class="card"><div class="secthead">Gratitud de la semana</div><div id="gr"></div></div>').querySelector('#gr');
  nights.forEach(({ day, log }) => {
    list.appendChild(div('<div style="margin-top:9px; font-size:13px;"><div style="color:var(--muted); font-size:11.5px; margin-bottom:2px;">' + esc(day) + '</div>' +
      log.pm.grat.map(g => '<div style="line-height:1.5;">· ' + esc(g) + '</div>').join('') + '</div>'));
  });
}
