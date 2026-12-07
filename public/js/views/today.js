/* Hoy: la pantalla principal. Arriba, la tarjeta de racha con UN solo
   siguiente paso; debajo, espejos (no jueces, regla 8): roca, gobernadores,
   balance de áreas, meta ⭐, acciones de hoy y constancia. */

import { append, div, esc, areaTag, progressBar, gauge, navRow, plural } from '../ui/dom.js';
import { go } from '../ui/router.js';
import { fenixSVG, flameIcon } from '../ui/fenix-art.js';
import { areaWheelSVG } from '../ui/area-wheel.js';
import { openNightRitual } from './night-ritual.js';
import { state } from '../store.js';
import { goalById, mainGoal } from '../goals.js';
import { AREAS, AREA_KEYS } from '../content.js';
import { todayKey, addDays, MONTHS_SHORT, WEEKDAY_NAMES, elapsedText } from '../dates.js';
import {
  streak, record, diagnose, nextStep, fenixState, firstLogDay, actionsOn, isActive, weekProgress, frequencyText,
  areaBalance, neglectedArea, neglectText, isGovernorAtRisk, BALANCE_WINDOW_DAYS, NIGHT_CUTOFF_HOUR,
  GOVERNOR_RISK, GOVERNOR_WARNING, TREND_RISK, TREND_WARNING
} from '../engine.js';

const CONSISTENCY_DAYS = 28;
const GOOD_DAY = 0.8;   // en la constancia, desde aquí un día se pinta como cumplido

export function renderToday(){
  const today = todayKey(), now = new Date();
  renderGreeting(now, today);
  if(!(state.goals || []).length) return renderSetupPrompt('goal');
  if(!state.actions.length) return renderSetupPrompt('actions');

  renderStreakCard(now, today);
  renderRock(today);
  renderGovernors(today);
  renderBalance(today);
  renderMainGoal(today);
  renderTodayActions(today);
  renderConsistency(today);
  append(navRow('Revisión semanal', 'estado, balance de áreas y avance de metas')).firstChild.onclick = () => go('review');
}

function renderGreeting(now, today){
  const hour = now.getHours();
  const greeting = hour < NIGHT_CUTOFF_HOUR ? 'Buenas noches' : hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const [, month, day] = today.split('-').map(Number);
  append('<div style="margin-bottom:14px;"><h1>' + greeting + '</h1><div class="sub">Hoy · ' + WEEKDAY_NAMES[now.getDay()] + ' ' + day + ' ' + MONTHS_SHORT[month - 1] + '</div></div>');
}

/** Sin meta o sin acciones no hay nada que mostrar: se invita a crearlas. */
function renderSetupPrompt(missing){
  const goal = mainGoal();
  const card = missing === 'goal'
    ? append('<div class="card"><div class="q">Define tu primera meta</div>' +
        '<div class="sub" style="margin-top:6px;">Todo en Fénix nace de una meta: tus acciones diarias, tu roca de cada mañana y tu ritual nocturno cuelgan de ella. Empecemos por ahí — toma menos de un minuto.</div>' +
        '<button class="btn primary" id="go">Crear mi meta</button></div>')
    : append('<div class="card"><div class="q">Elige tus acciones diarias</div>' +
        '<div class="sub" style="margin-top:6px;">Cada acción vive en una de tus 6 áreas' + (goal ? ' y puede servir a tu meta "' + esc(goal.name) + '"' : ' y puede servir a una meta') + '. Empieza con 3.</div>' +
        '<button class="btn primary" id="go">Elegir mis acciones</button></div>');
  card.querySelector('#go').onclick = () => missing === 'goal'
    ? go('onboarding', { step: 2, returning: true })
    : go('onboarding', { step: 3, chosen: [], returning: true });
}

/* ----- 1. Racha y siguiente paso ----- */

// Estado de la racha en palabras: espejo, nunca reproche (regla 9).
function streakStatus(today, current){
  const day = state.logs[today] || {};
  if(day.rec) return { t: 'congelada hoy', sub: 'Día de recuperación: la racha se conserva.' };
  if(day.am || day.pm) return { t: 'asegurada hoy', sub: day.pm ? 'Día completo.' : 'Tu mañana ya cuenta. Cierra el día esta noche.' };
  if(current > 0) return { t: 'en juego hoy', sub: 'Cualquier ritual de hoy la mantiene.' };
  if(!firstLogDay(state.logs)) return { t: '', sub: 'Tu primer ritual enciende la racha.' };
  return { t: '', sub: 'Qué bueno verte. Un ritual hoy y vuelve a encenderse.' };
}

function callToAction(step, day){
  const morning = () => go('am', { step: 1 });
  return {
    am: { t: '☀️ Empezar mi mañana', sub: '4 pasos · cerca de 1 minuto', go: morning,
      alt: { t: '🌙 Ir al ritual de la noche', go: openNightRitual } },
    pm: { t: '🌙 Cerrar mi día', sub: '3 pasos · cerca de 1 minuto', go: openNightRitual,
      alt: day.am ? null : { t: '☀️ Hacer mi mañana de todos modos', go: morning } },
    'pm-ayer': { t: '🌙 Cerrar el día de ayer', sub: 'Todavía es tu noche: se registra en ayer', go: openNightRitual, alt: null }
  }[step] || null;   // 'cerrado' y 'rec': el día ya está cerrado
}

function renderStreakCard(now, today){
  const day = state.logs[today] || {};
  const current = streak(state.logs, today), best = record(state.logs, today);
  const step = nextStep(state.logs, now), status = streakStatus(today, current), fenix = fenixState(state.logs, today);
  const week = diagnose(state.logs, today).week;
  const cta = callToAction(step, day);
  const resting = step === 'rec';
  const card = append('<div class="hero">' +
    '<div class="hrow"><span class="hfire" aria-hidden="true">' + flameIcon(30) + '</span><span class="hnum">' + current + '</span>' +
    '<span class="hlab">' + plural(current, 'día', 'días') + ' de racha' + (status.t ? '<br><b>' + status.t + '</b>' : '') + '</span>' +
    '<span class="fxwrap">' + fenixSVG(fenix, 76) + '<div class="fxcap">' + esc(fenix.stage.nom) + '</div></span></div>' +
    '<div class="sub" style="margin-top:6px;">' + status.sub + '</div>' +
    '<div class="hchips"><span class="' + (day.am ? 'on' : '') + '">☀️ Mañana' + (day.am ? ' ✓' : '') + '</span>' +
    '<span class="' + (day.pm || day.rec ? 'on' : '') + '">🌙 ' + (day.rec ? 'Recuperación ✓' : 'Noche' + (day.pm ? ' ✓' : '')) + '</span></div>' +
    (cta
      ? '<button class="btn primary" id="cta" style="padding:13px 14px;">' + cta.t + '<span class="cta-sub">' + cta.sub + '</span></button>' +
        (cta.alt ? '<button class="btn ghost" id="alt">' + cta.alt.t + '</button>' : '')
      : '<div class="hdone">' + (resting ? 'Día de recuperación ✓' : 'Día cerrado ✓') + '</div>' +
        '<div class="sub" style="margin-top:2px;">' + (resting ? 'Descansar también es parte del método.' : 'Descansa. Mañana tu ritual te espera.') + '</div>' +
        '<button class="btn ghost" id="alt" style="text-align:left; padding-left:0;">' + (resting ? 'Cambiar a ritual de noche completo' : 'Editar mi noche') + '</button>') +
    '<div class="hstats"><span>récord <b>' + best + '</b></span><span>cumplimiento 7d <b>' + (week.n && week.cump !== null ? week.cump + '%' : '—') + '</b></span></div>' +
    '</div>');
  if(cta){
    card.querySelector('#cta').onclick = cta.go;
    if(cta.alt) card.querySelector('#alt').onclick = cta.alt.go;
  }else card.querySelector('#alt').onclick = openNightRitual;
}

/* ----- 2. Roca de hoy 🪨 ----- */
function renderRock(today){
  const day = state.logs[today] || {};
  const rock = day.am && day.am.roca && state.actions.find(a => a.id === day.am.roca);
  if(!rock) return;
  const goal = goalById(rock.goalId), main = mainGoal(), servesMain = main && rock.goalId === main.id;
  append('<div class="card" style="border-color:var(--blue);"><div class="secthead" style="margin-bottom:4px;">🪨 Tu roca de hoy (el 20% que importa)</div>' +
    '<div style="font-size:14px; font-weight:600;">' + esc(rock.name) + '</div>' +
    (servesMain ? '<div class="sub" style="margin-top:3px; font-size:11.5px; color:var(--blue);">🪨 → ⭐ rueda hacia tu meta principal</div>'
      : (goal ? '<div class="sub" style="margin-top:3px; font-size:11.5px;">→ ' + esc(goal.name) + '</div>' : '')) +
    '</div>');
}

/* ----- 3. Gobernadores: paz mental y energía ----- */
function governorColor(value, trend){
  if(value < GOVERNOR_RISK || (trend !== null && trend <= TREND_RISK)) return 'var(--risk)';
  if(value < GOVERNOR_WARNING || (trend !== null && trend <= TREND_WARNING)) return 'var(--star)';
  return 'var(--calm)';
}
const trendArrow = t => t === null ? '' : (t > 0.3 ? ' ↑' : t < -0.3 ? ' ↓' : ' →');

function governorMessage(diag, paz, ener){
  if(paz === null) return { tone: 'calm', text: 'Registra tus primeras noches para ver tus gobernadores.' };
  if(diag.state === 'quemandose' || diag.state === 'apagado') return { tone: 'risk', text: 'Tus gobernadores están pidiendo una pausa. Toca para recalibrar.' };
  const dropping = paz < GOVERNOR_WARNING || ener < GOVERNOR_WARNING
    || (diag.trendEner ?? 0) <= TREND_WARNING || (diag.trendPaz ?? 0) <= TREND_WARNING;
  if(dropping) return { tone: 'warn', text: 'Alguno de tus gobernadores viene bajando esta semana. Vale la pena mirarlo.' };
  return { tone: 'calm', text: 'Tu ritmo se está sosteniendo.' };
}

function governorCell(value, trend, label){
  const color = value === null ? 'var(--line)' : governorColor(value, trend);
  return '<div class="gcell">' + gauge(value ?? 0, color) + '<div style="margin-top:-6px;"><span class="gval">' + (value ?? '—') + '</span>' +
    '<span style="font-size:13px; color:' + color + ';">' + trendArrow(trend) + '</span></div><div class="glab">' + label + '</div></div>';
}

function renderGovernors(today){
  const diag = diagnose(state.logs, today), week = diag.week;
  const paz = week.n ? week.paz : null, ener = week.n ? week.ener : null;
  // Con riesgo, el mensaje lleva a la Revisión semanal: ahí se nombra el estado (regla 8).
  const message = governorMessage(diag, paz, ener);
  const card = append('<div class="card"><div style="display:flex; justify-content:space-between; align-items:center;"><div class="secthead" style="margin:0;">Tus gobernadores · 7 días</div><span style="color:var(--muted);">♡</span></div><div class="gov2" style="margin-top:10px;">' +
    governorCell(paz, diag.trendPaz, 'paz mental') + governorCell(ener, diag.trendEner, 'energía') + '</div>' +
    '<button class="govmsg" id="gm" style="background:var(--' + message.tone + 'bg); color:var(--' + message.tone + ');">' + message.text + '</button></div>');
  card.querySelector('#gm').onclick = () => go('review');
}

/* ----- 4. Balance de áreas ----- */
function renderBalance(today){
  const balance = areaBalance(state.logs, state.actions, today), neglected = neglectedArea(balance);
  const anyNight = AREA_KEYS.some(k => balance[k].scheduledNights);
  const withoutActions = AREA_KEYS.filter(k => !balance[k].actions.length).map(k => AREAS[k].nom);
  // La invitación a actuar se apaga si un gobernador está en riesgo (regla 1).
  const invite = isGovernorAtRisk(state.logs, today) ? '' : ' ¿Una acción pequeña hoy?';
  const mirror = !anyNight ? 'Cierra algunas noches y aquí verás cómo se reparte tu atención.'
    : neglected ? '<b style="color:' + AREAS[neglected.key].color + ';">' + AREAS[neglected.key].nom + '</b>: ' + neglectText(neglected) + '.' + invite
    : 'Tus áreas con acción recibieron atención en los últimos días.';
  const card = append('<button class="card balcard" id="bal" style="width:100%; text-align:left; display:block;">' +
    '<div class="secthead" style="margin-bottom:6px;">Balance de tus áreas · ' + BALANCE_WINDOW_DAYS + ' días</div>' +
    '<div class="balmsg">' + mirror + '</div>' + areaWheelSVG(balance, neglected) +
    (withoutActions.length ? '<div class="sub" style="margin:0; font-size:11.5px;">Sin acción asignada: ' + withoutActions.join(', ') + '.</div>' : '') +
    '</button>');
  card.querySelector('#bal').onclick = () => go('review');
}

/* ----- 5. Meta principal ⭐ ----- */
function renderMainGoal(today){
  const goal = mainGoal();
  if(!goal) return;
  const years = goal.hor || 1;
  const goalActions = state.actions.filter(a => a.goalId === goal.id && isActive(a));
  const progress = weekProgress(state.logs, state.actions, today, a => a.goalId === goal.id);
  const pct = progress.total ? Math.round(progress.done / progress.total * 100) : 0;
  const card = append('<button class="card" style="width:100%; text-align:left; display:block;">' +
    '<div class="secthead" style="margin-bottom:4px;">⭐ Meta principal <span style="color:var(--star-text); text-transform:none; letter-spacing:0;">· a ' + years + ' ' + plural(years, 'año', 'años') + (goal.created ? ' · ' + elapsedText(goal.created) : '') + '</span></div>' +
    '<div style="font-size:14px; line-height:1.4; font-weight:600;">' + esc(goal.name) + '</div>' +
    (goal.why ? '<div class="sub" style="margin-top:4px; font-size:12px;">Propósito: ' + esc(goal.why) + '</div>' : '') +
    (goal.plan ? '<div class="sub clamp3" style="margin-top:4px; font-size:12px;">Plan: ' + esc(goal.plan) + '</div>' : '') +
    (goalActions.length
      ? '<div style="display:flex; justify-content:space-between; font-size:11px; color:var(--muted); margin-top:9px; margin-bottom:4px;">' +
        '<span>Avance esta semana</span><span>' + progress.done + ' de ' + progress.total + ' acciones</span></div>' + progressBar(pct)
      : '<div class="sub" style="margin-top:8px; font-size:11.5px; color:var(--warn);">Ninguna acción activa sirve a esta meta — la estrella está sin escalera. Toca para revisar.</div>') +
    '</button>');
  card.firstChild.onclick = () => go(goalActions.length ? 'metas' : 'acts');
}

/* ----- 6. Acciones de hoy (las activas que tocan hoy) ----- */
function renderTodayActions(today){
  const day = state.logs[today] || {};
  const done = (day.pm && day.pm.done) || [];
  const scheduled = actionsOn(state.actions, today, state.logs);
  const notToday = state.actions.filter(a => isActive(a) && !scheduled.includes(a)).length;
  const saved = state.actions.filter(a => !isActive(a)).length;
  const card = append('<div class="card"><div class="secthead">Tus acciones de hoy</div><div id="al"></div></div>').firstChild;
  const list = card.querySelector('#al');
  if(!scheduled.length) list.appendChild(div('<div class="sub" style="margin:0;">Hoy no te toca ninguna acción. Día libre de acciones: tus rituales siguen contando.</div>'));
  scheduled.forEach(a => {
    const isDone = done.includes(a.id);
    list.appendChild(div('<div style="display:flex; align-items:center; gap:9px; padding:7px 0; font-size:13.5px;">' +
      '<span style="color:' + (isDone ? 'var(--calm)' : 'var(--muted)') + '; font-weight:600;">' + (isDone ? '✓' : '○') + '</span>' +
      '<span style="flex:1;">' + esc(a.name) + (a.days ? '<div class="sub" style="margin:0; font-size:11px;">' + frequencyText(a) + '</div>' : '') + '</span>' +
      areaTag(AREAS[a.area]) + '</div>'));
  });
  const notes = [];
  if(notToday) notes.push(notToday + ' ' + plural(notToday, 'activa no toca', 'activas no tocan') + ' hoy');
  if(saved) notes.push(saved + ' ' + plural(saved, 'guardada', 'guardadas') + ' en el plan de tus metas');
  if(!notes.length) return;
  const link = div('<button class="btn ghost" style="text-align:left; padding:6px 0 0; margin:0; font-size:11.5px; color:var(--muted);">' + notes.join(' · ') + ' ›</button>').firstChild;
  link.onclick = () => go('acts', { from: 'hoy' });
  card.appendChild(link);
}

/* ----- 7. Constancia: últimas 4 semanas ----- */
function consistencyColor(day){
  if(!day) return 'var(--heat-empty)';
  if(day.rec) return 'var(--recov)';
  if(day.pm && typeof day.pm.pct !== 'number') return 'var(--blue)';   // no tocaba nada: noche cerrada
  if(day.pm) return day.pm.pct >= GOOD_DAY ? 'var(--blue)' : (day.pm.pct > 0 ? 'var(--heat-partial)' : 'var(--heat-bad)');
  if(day.am) return 'var(--heat-partial)';
  return 'var(--heat-empty)';
}

function renderConsistency(today){
  const grid = append('<div class="card"><div class="secthead">Constancia · últimas 4 semanas</div><div class="heat" id="hm"></div>' +
    '<div class="legend"><span><i style="background:var(--blue);"></i>cumplido</span>' +
    '<span><i style="background:var(--heat-partial);"></i>parcial</span>' +
    '<span><i style="background:var(--recov);"></i>recuperación</span></div></div>').querySelector('#hm');
  for(let i = CONSISTENCY_DAYS - 1; i >= 0; i--){
    const d = addDays(today, -i), cell = document.createElement('div');
    cell.style.background = consistencyColor(state.logs[d]);
    cell.title = d;
    grid.appendChild(cell);
  }
}
