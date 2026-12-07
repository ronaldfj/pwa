/* Cierre de ritual: tras mañana, noche o recuperación se muestra el fénix,
   la racha (animada si sube), una frase y, si aplica, hito, crecimiento o
   reencendido. Vuelve sola a Hoy: no agrega toques al ritual (regla 10). */

import { append, esc, plural } from '../ui/dom.js';
import { go, view, setScreenTimer } from '../ui/router.js';
import { fenixSVG, flameIcon } from '../ui/fenix-art.js';
import { state } from '../store.js';
import { CLOSING_PHRASES } from '../content.js';
import { todayKey, formatDayShort } from '../dates.js';
import { streak, record, fenixState, isMilestone } from '../engine.js';
import { vibrate } from '../device.js';

const CLOSE_MS = 3200, CLOSE_BIG_MS = 5200;
const STREAK_BUMP_DELAY_MS = 650;
const SHOW_NEXT_STAGE_WITHIN_DAYS = 3;

/** Foto de la racha y el fénix ANTES de registrar un ritual, para comparar después. */
export function pulse(){
  const today = todayKey();
  return { streak: streak(state.logs, today), record: record(state.logs, today), fenix: fenixState(state.logs, today) };
}

/**
 * Compara antes/después del ritual y arma la celebración. Si la racha llega a
 * un hito por primera vez en el historial, lo agrega a Logros (antes de save(),
 * así se guarda una sola vez). kind: 'am' | 'pm' | 'rec'.
 */
export function prepareClosing(kind, before, extra = {}){
  const today = todayKey(), current = streak(state.logs, today), fenix = fenixState(state.logs, today);
  const closing = { kind, before: before.streak, streak: current, fenix, extra, rose: current > before.streak };
  if(closing.rose && isMilestone(current)){
    closing.milestone = current;
    const name = 'Racha de ' + current + ' días de rituales';
    if(before.record < current && !state.logros.some(l => l.startsWith(name))){
      state.logros.push(name + ' (' + formatDayShort(today) + ')');
      closing.addedToAchievements = true;
    }
  }
  if(fenix.stageIndex > before.fenix.stageIndex) closing.grewTo = fenix.stage.nom;
  if(before.fenix.days > 0 && before.fenix.flame !== 'viva' && fenix.flame === 'viva') closing.rekindled = true;
  return closing;
}

export function showClosing(closing){
  vibrate(closing.milestone || closing.grewTo ? [30, 60, 40] : 25);
  go('cierre', { closing });
}

function title(c){
  if(c.kind === 'am') return 'Mañana lista';
  if(c.kind === 'rec') return 'Descanso registrado';
  return c.extra.edited ? 'Noche actualizada' : (c.extra.yesterday ? 'Día de ayer cerrado' : 'Día cerrado');
}

function phrase(c){
  if(c.kind === 'am') return c.extra.rock ? 'Tu roca: <b>' + esc(c.extra.rock) + '</b>. ' + CLOSING_PHRASES.am : CLOSING_PHRASES.am;
  if(c.kind === 'pm') return 'Buenas noches. ' + CLOSING_PHRASES.pm;
  return CLOSING_PHRASES.rec + ' Tu racha se conserva.';
}

function notes(c){
  const out = [];
  if(c.rekindled) out.push('<div class="cnote">Tu fénix vuelve a encenderse. Qué bueno verte.</div>');
  if(c.grewTo) out.push('<div class="cnote hl">Tu fénix creció: ahora es <b>' + esc(c.grewTo) + '</b>.</div>');
  if(c.milestone) out.push('<div class="cnote hl">Hito: <b>' + c.milestone + ' días seguidos</b>.' + (c.addedToAchievements ? ' Lo sumamos a tus logros.' : '') + '</div>');
  // Regla 1: con un gobernador bajo, nunca empujar. Solo permiso para lo mínimo.
  if(c.kind === 'pm' && c.extra.lowGovernor) out.push('<div class="cnote">Hoy fue pesado. Mañana, lo mínimo basta.</div>');
  if(!c.grewTo && c.fenix.next && c.fenix.daysToNext <= SHOW_NEXT_STAGE_WITHIN_DAYS){
    out.push('<div class="sub">' + c.fenix.daysToNext + ' ' + plural(c.fenix.daysToNext, 'día', 'días') + ' para que tu fénix sea ' + esc(c.fenix.next.nom) + '.</div>');
  }
  return out.join('');
}

export function renderRitualClose(){
  const c = view.closing, big = !!(c.milestone || c.grewTo);
  const streakSuffix = c.rose ? '' : (c.kind === 'rec' ? ' · congelada' : ' · asegurada');
  const screen = append('<div class="cierre' + (big ? ' grande' : '') + '" role="status" aria-live="polite">' +
    '<div class="pop">' + fenixSVG(c.fenix, big ? 170 : 150) + '</div>' +
    '<div class="ctitle">' + title(c) + '</div>' +
    '<div class="cstreak"><span class="cfire" aria-hidden="true">' + flameIcon(18) + '</span> <span id="cs">' + (c.rose ? c.before : c.streak) + '</span> ' + plural(c.streak, 'día', 'días') + streakSuffix + '</div>' +
    '<div class="sub" style="max-width:300px;">' + phrase(c) + '</div>' + notes(c) +
    '<div class="sub" style="margin-top:22px; font-size:12px;">Toca para continuar</div></div>');
  const leave = () => { if(view.name === 'cierre') go('hoy'); };
  screen.firstChild.onclick = leave;
  if(c.rose) setTimeout(() => {
    const counter = screen.querySelector('#cs');
    if(counter){ counter.textContent = c.streak; counter.classList.add('bump'); }
  }, STREAK_BUMP_DELAY_MS);
  setScreenTimer(setTimeout(leave, big ? CLOSE_BIG_MS : CLOSE_MS));
}
